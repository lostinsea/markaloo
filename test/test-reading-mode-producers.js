"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const tabsSource = fs.readFileSync(path.join(__dirname, "..", "src", "custom-tabs.js"), "utf8");
const renderer = fs.readFileSync(path.join(__dirname, "..", "src", "renderer.js"), "utf8");
function declaration(source, name) {
  const start = source.indexOf("function " + name + "(");
  assert.ok(start >= 0, "production declaration exists: " + name);
  // Named declarations in these regions start at column zero or two.
  const indent = source.slice(source.lastIndexOf("\n", start) + 1, start);
  const end = source.indexOf("\n" + indent + "}", start);
  assert.ok(end > start, "production declaration ends: " + name);
  return source.slice(start, end + indent.length + 2);
}
let passed = 0, total = 0;
function test(name, run) {
  total++;
  try { run(); passed++; console.log("PASS " + name); }
  catch (error) { console.log("FAIL " + name + "  -> " + error.stack); }
}
const comparison = vm.createContext({});
for (const name of ["normaliseNewlines", "sameDocument"]) {
  vm.runInContext(declaration(tabsSource, name), comparison);
}
function compareWithScans(left, right) {
  return vm.runInContext(`(() => {
    const indexOf = String.prototype.indexOf;
    const replace = String.prototype.replace;
    let scans = 0, normalizations = 0;
    String.prototype.indexOf = function (...args) { scans++; return indexOf.apply(this, args); };
    String.prototype.replace = function (...args) { normalizations++; return replace.apply(this, args); };
    try {
      return [sameDocument(${JSON.stringify(left)}, ${JSON.stringify(right)}), scans, normalizations];
    } finally {
      String.prototype.indexOf = indexOf;
      String.prototype.replace = replace;
    }
  })()`, comparison);
}
test("sameDocument answers equal LF strings without newline scans", () => {
  assert.deepEqual(Array.from(compareWithScans(["A", "B"].join("\n"), "A\nB")), [true, 0, 0]);
});
test("sameDocument detects same-length LF edits without normalization", () => {
  assert.deepEqual(Array.from(compareWithScans("A\nB", "A\nC")), [false, 2, 0]);
});
test("sameDocument normalizes CRLF and LF but rejects different content", () => {
  const [equal, , equalNormalizations] = compareWithScans("A\nB", "A\r\nB");
  const [different, , differentNormalizations] = compareWithScans("A\r\nB", "A\nC");
  assert.deepEqual([equal, equalNormalizations], [true, 2]);
  assert.deepEqual([different, differentNormalizations], [false, 2]);
});
function cacheFixture() {
  const tab = { id: 1, filePath: "a.md" };
  const state = { content: "X\r\nbody", originalContent: "X\r\nbody",
    normalisedContent: "X\nbody", normalisedOriginalContent: "X\nbody",
    readingKey: "initial-X", readingWitness: {}, generation: 1 };
  const sandbox = { documentState: new WeakMap([[tab, state]]), tabs: [tab],
    tabPathAliases: new Map(), nextDocumentGeneration: 1, readingSourceSequence: 0,
    window: {}, console, Object, normaliseTabPath: value => ({ spelling: value }),
    getActiveTab: () => tab, liveDocument: () => state.content,
    mayMutateDocument: () => true, bumpDocumentRevision(owner) {
      const current = sandbox.documentState.get(owner);
      current.mutationRevision = (current.mutationRevision || 0) + 1;
    },
    freshEditorState: () => ({ open: false }) };
  sandbox.sameDocument = (a, b) => a.replace(/\r\n?/g, "\n") === b.replace(/\r\n?/g, "\n");
  vm.createContext(sandbox);
  for (const name of ["normaliseNewlines", "normalisedSnapshot", "freshReadingKey",
    "installReadingCache", "installOriginalContent", "spellDocumentContent", "restoreNewlineSpelling",
    "admitReadingSource", "setCleanDocument", "adoptCleanDocument", "snapshotTabAdoption", "restoreTabAdoption"]) {
    vm.runInContext(declaration(tabsSource, name), sandbox);
  }
  return { tab, state, sandbox };
}
test("cache admission normalizes only at the boundary and returns the current label", () => {
  const { tab, state, sandbox: s } = cacheFixture();
  assert.equal(s.admitReadingSource(tab, { source: "X\nbody" }), state.readingKey);
  assert.equal(s.admitReadingSource(tab, { source: "Y\nbody" }), null);
});
test("actual initialization and every content writer maintain labels and fresh installation witnesses", () => {
  const { tab, sandbox: s } = cacheFixture();
  const identity = { documentRef: "producer-document" };
  Object.assign(s, { cachedSpellingFor: (_tab, content) => content,
    inEditMode: () => true, renderTabs() {}, saveTabs() {},
    activeTabId: 1, tabForDocumentIdentity: value => value === identity ? tab : null, snapshotActiveTab() {},
    isDirty: owner => s.documentState.get(owner).dirty, diskVersionForAdoption: () => null });
  for (const name of ["defineDocumentAccessors", "foldDocumentContent", "adoptDocumentContent",
    "adoptExactEditorContent", "applySaveResultDecision"])
    vm.runInContext(declaration(tabsSource, name), s);
  const state = s.defineDocumentAccessors(tab, "initial");
  state.admission = { ref: identity.documentRef };
  s.liveDocument = () => tab.content;
  assert.equal(s.admitReadingSource(tab, { source: "initial" }), state.readingKey);
  const routes = [
    () => { tab.content = "setter"; },
    () => s.setCleanDocument(tab, "clean"),
    () => s.foldDocumentContent(tab, "fold"),
    () => s.adoptDocumentContent(tab, "adopt"),
    () => s.adoptExactEditorContent("exact"),
    () => assert.equal(s.applySaveResultDecision({
      identity, mayMutate: true, success: true, savedContent: "exact",
    }), true),
  ];
  for (const route of routes) {
    const witness = state.readingWitness, key = state.readingKey, content = state.content;
    route();
    assert.notEqual(state.readingWitness, witness, "the actual writer installed a fresh witness");
    assert.equal(s.admitReadingSource(tab, { source: state.content }), state.readingKey);
    if (state.content !== content) assert.notEqual(state.readingKey, key);
    else assert.equal(state.readingKey, key, "same-content Save preserves only the content label");
  }
  const prior = state.readingWitness;
  s.liveDocument = () => "live preview edit";
  assert.ok(s.admitReadingSource(tab, { source: "live preview edit" }));
  assert.equal(state.content, "live preview edit", "real admission folds the actual live producer text");
  assert.notEqual(state.readingWitness, prior);
});
test("every same-content installation gets a fresh witness but keeps its label", () => {
  const { tab, state, sandbox: s } = cacheFixture(), prior = state.readingWitness;
  s.installReadingCache(tab, state, "X\nbody");
  assert.equal(state.readingKey, "initial-X");
  assert.notEqual(state.readingWitness, prior);
});
test("restoring the exact disk bytes reuses canonical text without rescanning", () => {
  const { tab, sandbox: s } = cacheFixture();
  vm.runInContext(declaration(tabsSource, "defineDocumentAccessors"), s);
  const state = s.defineDocumentAccessors(tab, "A\r\nB");
  tab.content = "A\r\nC";
  assert.equal(state.dirty, true);
  const canonicalize = s.normaliseNewlines;
  const scanned = [];
  s.normaliseNewlines = value => { scanned.push(value); return canonicalize(value); };
  tab.content = "A\r\nB";
  assert.equal(state.dirty, false);
  assert.deepEqual(scanned, []);
  tab.content = "A\nD";
  assert.equal(state.dirty, true);
  assert.deepEqual(scanned, ["A\nD"]);
});
test("real adoption rollback restores X label with a fresh witness", () => {
  const { tab, state, sandbox: s } = cacheFixture(), witness = state.readingWitness;
  state.editor = { open: false };
  const prior = s.snapshotTabAdoption(tab, tab.filePath);
  assert.equal(state.readingAdoption, prior.operation);
  assert.notEqual(state.readingAdoption, prior, "tab state cannot retain the old full-document snapshot");
  assert.deepEqual(Object.keys(state.readingAdoption), []);
  assert.equal(s.adoptCleanDocument(tab, "Y", null, prior), true);
  const installed = state.readingWitness;
  assert.equal(state.content, "Y", "the adoption really installed Y");
  assert.notEqual(state.readingKey, "initial-X");
  assert.equal(s.restoreTabAdoption(tab, prior), true);
  assert.equal(state.content, "X\r\nbody");
  assert.equal(state.normalisedContent, "X\nbody");
  assert.equal(state.normalisedOriginalContent, "X\nbody");
  assert.equal(state.readingKey, "initial-X");
  assert.notEqual(state.readingWitness, witness);
  assert.notEqual(state.readingWitness, installed);
  assert.equal(s.restoreTabAdoption(tab, prior), false, "duplicate cleanup cannot restore twice");
});

function shutdownFoldFixture() {
  const { tab, sandbox: s } = cacheFixture();
  Object.assign(s, {
    activeTabId: tab.id,
    inEditMode: () => true,
    pendingSaveStatusForShutdown: () => ({ pending: false }),
    frozenDocumentOperationsDropped: false,
    newlineAlignmentDiagnosticsEnabled: false,
  });
  for (const name of [
    "defineDocumentAccessors", "uniformNewlineEnding", "restoreNewlineSpelling",
    "spellDocumentContent", "foldDocumentContent", "snapshotActiveTab",
    "isDirty", "dirtyTabNames",
  ]) vm.runInContext(declaration(tabsSource, name), s);
  tab.filename = "a.md";
  return { tab, sandbox: s };
}
test("shutdown adopts a same-length LF edit and its displayed reading key", () => {
  const { tab, sandbox: s } = shutdownFoldFixture();
  const state = s.defineDocumentAccessors(tab, "A\nB");
  const before = state.readingWitness;
  s.window.markdownEditor = { value: "A\nC" };
  s.window.displayedReadingKeyForContent = (owner, source) =>
    owner === tab && source === "A\nC" ? "display-C" : null;
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md"]);
  assert.equal(tab.content, "A\nC");
  assert.equal(tab.originalContent, "A\nB");
  assert.equal(state.readingKey, "display-C");
  assert.notEqual(state.readingWitness, before);
  const folded = state.readingWitness;
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md"]);
  assert.equal(state.readingWitness, folded, "repeated close did not reinstall the same content");
});
test("shutdown uses the current exact cache and disk baseline after same-length edits", () => {
  const { tab, sandbox: s } = shutdownFoldFixture();
  const other = { id: 2, filename: "other.md" };
  s.tabs.push(other);
  const state = s.defineDocumentAccessors(tab, "A\r\nB");
  s.defineDocumentAccessors(other, "A\r\nB");
  const editor = s.window.markdownEditor = { value: "A\nC" };
  tab.content = "A\r\nX";
  other.content = "A\r\nY";
  s.window.displayedReadingKeyForContent = (owner, source) =>
    owner === tab && source === "A\nC" ? "display-C" : null;
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md", "other.md"]);
  assert.equal(tab.content, "A\r\nC");
  assert.equal(state.readingKey, "display-C");
  assert.equal(other.content, "A\r\nY");
  const folded = state.readingWitness;
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md", "other.md"]);
  assert.equal(state.readingWitness, folded, "normalization alone did not reinstall the reading source");

  tab.content = "A\r\nX";
  editor.value = "A\nC";
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md", "other.md"]);
  assert.equal(tab.content, "A\r\nC", "a cache-only write invalidates the prior comparison");

  tab.originalContent = "A\rD";
  editor.value = "A\nD";
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["other.md"]);
  assert.equal(tab.content, "A\rD", "undo uses the current exact disk spelling");
  assert.equal(tab.originalContent, "A\rD");
});
test("shutdown witnesses exact UTF-8 byte counts without walking ASCII documents in JavaScript", () => {
  const { tab, sandbox: s } = shutdownFoldFixture();
  const core = fs.readFileSync(path.join(__dirname, "..", "src", "file-helpers-core.js"), "utf8");
  vm.runInContext(declaration(core, "utf8ByteLength"), s);
  const counter = vm.runInContext(`(() => {
    const charCodeAt = String.prototype.charCodeAt;
    let scanned = 0;
    String.prototype.charCodeAt = function (...args) {
      scanned++;
      return charCodeAt.apply(this, args);
    };
    return { count: () => scanned, restore: () => { String.prototype.charCodeAt = charCodeAt; } };
  })()`, s);
  const witnesses = [];
  s.fileHelpers = { utf8ByteLength: s.utf8ByteLength };
  s.newlineAlignmentDiagnosticsEnabled = true;
  s.reportNewlineAlignment = (...witness) => witnesses.push(witness);
  const prefix = "x".repeat(2 * 1024 * 1024 - 4);
  try {
    for (const [original, editor] of [
      [prefix + "\nB", prefix + "\nCC"],
      [prefix + "\r\nB", prefix + "\nCC"],
    ]) {
      witnesses.length = 0;
      s.defineDocumentAccessors(tab, original);
      s.window.markdownEditor = { value: editor };
      assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md"]);
      assert.ok(tab.content.endsWith("CC"), "the shutdown fold adopted the live edit");
      assert.deepEqual(witnesses, [[1, Buffer.byteLength(original) + Buffer.byteLength(editor), "uniform"]]);
    }
    assert.equal(counter.count(), 0, "ASCII witnesses did not run the code-unit loop");
    const unicode = prefix + "\u0080\u07ff\u0800\ud83d\ude80\ud800A\udc00";
    assert.equal(s.fileHelpers.utf8ByteLength(unicode), Buffer.byteLength(unicode));
    assert.ok(counter.count() > 0, "the counter sees the exact Unicode fallback");
  } finally {
    counter.restore();
  }
});

test("shutdown reads the canonical text of restored mixed endings rather than the editor input", () => {
  const { tab, sandbox: s } = shutdownFoldFixture();
  for (const name of ["splitNewlineSpellings", "preferredNewline", "matchingLines", "mapConsensusLineEndings"]) {
    vm.runInContext(declaration(tabsSource, name), s);
  }
  const state = s.defineDocumentAccessors(tab, "A\rB\nC");
  s.window.markdownEditor = { value: "A\n\nC" };
  s.window.displayedReadingKeyForContent = (owner, source) =>
    owner === tab && source === "A\nC" ? "display-restored" : null;
  assert.deepEqual(Array.from(s.dirtyTabNames()), ["a.md"]);
  assert.equal(tab.content, "A\r\nC", "adjacent bare CR and LF formed a single newline");
  assert.equal(tab.originalContent, "A\rB\nC");
  assert.equal(state.normalisedContent, "A\nC");
  assert.equal(state.readingKey, "display-restored");
});

test("intervening Z refuses the whole rollback including metadata", () => {
  const { tab, state, sandbox: s } = cacheFixture();
  state.editor = { open: false };
  const prior = s.snapshotTabAdoption(tab, tab.filePath);
  s.adoptCleanDocument(tab, "Y", null, prior);
  s.installReadingCache(tab, state, "Z");
  state.generation = 99;
  const key = state.readingKey, witness = state.readingWitness;
  assert.equal(s.restoreTabAdoption(tab, prior), false);
  assert.equal(state.content, "Z");
  assert.equal(state.generation, 99);
  assert.equal(state.readingKey, key);
  assert.equal(state.readingWitness, witness);
});
test("live mutation without cache installation still refuses post-adoption rollback", () => {
  const { tab, state, sandbox: s } = cacheFixture();
  state.editor = { open: false };
  const prior = s.snapshotTabAdoption(tab, tab.filePath);
  s.adoptCleanDocument(tab, "Y", null, prior);
  const witness = state.readingWitness;
  state.mutationRevision++;
  assert.equal(s.restoreTabAdoption(tab, prior), false);
  assert.equal(state.content, "Y");
  assert.equal(state.readingWitness, witness);
});
test("pre-install failure restores metadata once without inventing restored content", () => {
  const { tab, state, sandbox: s } = cacheFixture();
  const prior = s.snapshotTabAdoption(tab, tab.filePath);
  state.pathKey = "temporary";
  assert.equal(s.restoreTabAdoption(tab, prior), true);
  assert.equal(state.pathKey, undefined);
  assert.equal(state.readingKey, "initial-X");
});
test("closed and replacement lifetimes cannot restore their old operation", () => {
  for (const replacement of [false, true]) {
    const { tab, state, sandbox: s } = cacheFixture();
    const prior = s.snapshotTabAdoption(tab, tab.filePath);
    if (replacement) s.documentState.set(tab, { ...state }); else s.tabs.length = 0;
    assert.equal(s.restoreTabAdoption(tab, prior), false);
  }
});
test("displayed Source lookup is independent of pending cache/editor text", () => {
  const source = {}, tab = { id: 3 }, s = {
    readingDisplay: { source, tab, key: "display-X", selection: 7, generation: 4 },
    fileOpenSequence: 7, renderGeneration: 4, readingPresentationRevision: 8,
    window: { CustomTabs: { getActiveTab: () => tab } },
  };
  vm.createContext(s);
  vm.runInContext(declaration(renderer, "readingPresentationContext") +
    "\n" + declaration(renderer, "readingSourceIdentity"), s);
  assert.equal(s.readingSourceIdentity(source), "display-X");
  assert.equal(s.readingSourceIdentity({}), null);
  s.fileOpenSequence++;
  assert.equal(s.readingSourceIdentity(source), null);
});
test("final publication uses exact patcher associations, never an undefined target map", () => {
  const source = {}, nested = {}, fresh = { querySelectorAll: () => [nested] };
  const body = { querySelectorAll: () => [], getAttribute: () => null };
  const nestedBody = { querySelector: () => ({}) };
  const descriptor = { readingCode: {} }, bindings = new WeakMap([[nested, descriptor]]);
  const tab = { id: 3 };
  const s = {
    readingDisplay: { tab, source, key: "X", selection: 7, generation: 4,
      associations: [{ fresh, body, bindings, targets: new Map([[fresh, body], [nested, nestedBody]]) }] },
    renderGeneration: 4, fileOpenSequence: 7, readingPresentationRevision: 2,
    readingAttributeRecords: new WeakMap(), readingGeneratedContainers: new WeakMap(),
    readingPseudoRecords: new WeakMap(), readingCollapsibleSections: new WeakMap(), Event: class {},
    window: { CustomTabs: { getActiveTab: () => tab }, dispatchEvent() {} },
    editorScroll: { bindReadingPresentation(_source, _context, associations) {
      assert.equal(associations[0].owners[0].body, nestedBody);
      return { status: "bound" };
    }, publishTextSource: () => ({ status: "published" }) },
  };
  vm.createContext(s);
  for (const name of ["readingPresentationContext", "readingSourceIdentity", "readingFinalAssociation", "publishReadingPresentation"])
    vm.runInContext(declaration(renderer, name), s);
  body.querySelector = () => ({});
  assert.equal(s.publishReadingPresentation(source), true);
});
console.log(`=== ${passed}/${total} passed ===`);
process.exitCode = passed === total ? 0 : 1;
