'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { create, normalise, newOrigins, spliceOrigins, originSpans } = require('../src/heading-folds');

function bind(model, owner, path, exact, options) {
  const source = normalise(exact);
  const headings = [...source.matchAll(/^(\uFEFF)?(> ?)?( {0,3}#{1,6}) .+$/gm)].map(match => ({
    start: match.index + (match[1]?.length ?? 0) + (match[2]?.length ?? 0), end: match.index + match[0].length,
    scope: match[2] ? '/BLOCKQUOTE' : '',
  }));
  for (const match of source.matchAll(/^[A-Za-z][A-Za-z ]*(?:\n[A-Za-z][A-Za-z ]*)*\n(?:=+|-+)$/gm)) {
    headings.push({ start: match.index, end: match.index + match[0].length, scope: '', setext: true });
  }
  headings.sort((a, b) => a.start - b.start);
  return model.bind(owner, path, source, headings, options);
}
const path = 'folds.md', owner = {}, model = create();
const first = '## Same\n\nFirst body.\n\n', second = '## Same\n\nSecond body.\n\n';
const quote = '> ## Same\n>\n> Quoted body.\n\n';
const tail = '## Untouched\n\nStable body.\n\nFinal text.\n';
const lf = first + second + quote + tail;
const crlf = lf.replace(/\n/g, '\r\n');
const states = snapshot => snapshot.rows.map(row => row.identity.collapsed);
const original = bind(model, owner, path, crlf, { saved: true });
assert.deepEqual(states(original), [false, false, false, false]);
for (const i of [1, 2, 3]) original.rows[i].identity.collapsed = true;
assert.deepEqual(states(bind(model, owner, path, lf)), [false, true, true, true]);
console.log('PASS CRLF and LF projections share the exact same heading ownership');

const after = second + quote + tail;
const deleted = bind(model, owner, path, after);
assert.deepEqual(states(deleted), [true, true, true]);
assert.strictEqual(deleted.rows[0].identity, original.rows[1].identity);
console.log('PASS deleting the first duplicate does not substitute its identity');

const rank = after.replace('## Same', '### Same');
const changed = bind(model, owner, path, rank, { edit: { before: after, after: rank,
  from: 0, to: 0, end: 1, heading: { start: 0, end: '## Same'.length } } });
assert.strictEqual(changed.rows[0].identity, deleted.rows[0].identity);
assert.deepEqual(states(bind(model, owner, path, after, { restore: deleted })), [true, true, true]);
assert.deepEqual(states(bind(model, owner, path, rank, { restore: changed })), [true, true, true]);
console.log('PASS heading rank and history checkpoints preserve the selected identity');

const draft = '## Same\n\nDraft body.\n\n' + rank;
const added = bind(model, owner, path, draft);
assert.deepEqual(states(added), [false, true, true, true]);
added.rows[0].identity.collapsed = true;
const restored = bind(model, owner, path, lf, { restore: original });
assert.deepEqual(states(restored), [false, true, true, true]);
console.log('PASS Discard restores expanded and folded duplicates without draft inheritance');

const prependOwner = {}, prependPath = 'prepend.md';
const beforePrepend = bind(model, prependOwner, prependPath, second);
beforePrepend.rows[0].identity.collapsed = true;
model.advance(prependOwner, { before: second, after: first + second, from: 0, to: 0, end: first.length });
const prepended = bind(model, prependOwner, prependPath, first + second);
assert.deepEqual(states(prepended), [false, true]);
assert.strictEqual(prepended.rows[1].identity, beforePrepend.rows[0].identity);
console.log('PASS inserting a duplicate at the heading start does not rename the existing heading');

const quoteOwner = {}, quotePath = 'quote-prepend.md';
const beforeQuote = bind(model, quoteOwner, quotePath, quote);
const quoteIdentity = beforeQuote.rows[0].identity;
quoteIdentity.collapsed = true;
quoteIdentity.anchor = 'same-1';
const insertedQuote = '## Same\n>\n> New body.\n>\n> ';
const doubledQuote = quote.slice(0, 2) + insertedQuote + quote.slice(2);
model.advance(quoteOwner, { before: quote, after: doubledQuote, from: 2, to: 2, end: 2 + insertedQuote.length });
const quoteCheckpoint = model.snapshot(quoteOwner, doubledQuote);
assert.deepEqual(quoteCheckpoint.rows.map(row => row.start), [2 + insertedQuote.length]);
const quotedDuplicates = bind(model, quoteOwner, quotePath, doubledQuote);
assert.deepEqual(states(quotedDuplicates), [false, true]);
assert.strictEqual(quotedDuplicates.rows[1].identity, quoteIdentity);
assert.equal(quotedDuplicates.rows[1].identity.anchor, 'same-1');
console.log('PASS a quoted prepend rebases the original heading through the exact draft checkpoint');

const innerIndent = {}, innerPath = 'quote-inner-indent.md';
const innerSource = '>   ## Same\n>\n> Old body.\n';
const beforeInnerPaste = bind(model, innerIndent, innerPath, innerSource);
assert.equal(beforeInnerPaste.rows[0].start, 2);
assert.equal(innerSource.indexOf('##'), 4);
beforeInnerPaste.rows[0].identity.collapsed = true;
beforeInnerPaste.rows[0].identity.anchor = 'old-heading';
const innerPasteAt = 3;
const innerDraft = innerSource.slice(0, innerPasteAt) + insertedQuote + innerSource.slice(innerPasteAt);
assert.equal(innerDraft, '>  ## Same\n>\n> New body.\n>\n>  ## Same\n>\n> Old body.\n');
model.advance(innerIndent, { before: innerSource, after: innerDraft, from: innerPasteAt, to: innerPasteAt,
  end: innerPasteAt + insertedQuote.length });
const afterInnerPaste = bind(model, innerIndent, innerPath, innerDraft);
assert.deepEqual(states(afterInnerPaste), [false, true]);
assert.strictEqual(afterInnerPaste.rows[1].identity, beforeInnerPaste.rows[0].identity);
assert.equal(afterInnerPaste.rows[1].identity.anchor, 'old-heading');
console.log('PASS a paste inside quote indentation transfers neither fold nor anchor to the new heading');

const replaceIndentOwner = {}, replaceIndentPath = 'quote-indent-replacement.md';
const beforeIndentReplacement = bind(model, replaceIndentOwner, replaceIndentPath, innerSource);
const originalIndentIdentity = beforeIndentReplacement.rows[0].identity;
originalIndentIdentity.collapsed = true;
originalIndentIdentity.anchor = 'same';
const replacedIndent = innerSource.slice(0, 3) + insertedQuote + innerSource.slice(4);
model.advance(replaceIndentOwner, { before: innerSource, after: replacedIndent, from: 3, to: 4,
  end: 3 + insertedQuote.length });
const afterIndentReplacement = bind(model, replaceIndentOwner, replaceIndentPath, replacedIndent);
assert.deepEqual(states(afterIndentReplacement), [false, true]);
assert.strictEqual(afterIndentReplacement.rows[1].identity, originalIndentIdentity);
assert.equal(afterIndentReplacement.rows[1].identity.anchor, 'same');
console.log('PASS replacing quote indentation leaves the original fold and anchor on the old body');

for (const transition of [
  { before: '\n   ## Same\n\nOld body.\n', from: 3, to: 4, insert: '## Same\n\nNew body.\n\n  ',
    expected: [false, true], survivor: 1 },
  { before: '\uFEFF   ## Same\n\nOld body.\n', from: 3, to: 4, insert: '## Same\n\nNew body.\n\n  ',
    expected: [false, true], survivor: 1 },
  { before: '\n  ## Same\n\nOld body.\n', from: 2, to: 2, insert: '## Same\n\nNew body.\n\n ',
    expected: [false, true], survivor: 1 },
  { before: '   ## Same\n\nOld body.\n', from: 3, to: 3, insert: '#', expected: [true], survivor: 0 },
  { before: '> ## Same\n>\n> Old body.\n', from: 1, to: 2, insert: '', expected: [true], survivor: 0 },
]) {
  const { before, from, to, insert, expected, survivor } = transition;
  const after = before.slice(0, from) + insert + before.slice(to);
  const edit = { before, after, from, to, end: from + insert.length };
  for (const provisional of [false, true]) {
    const active = {};
    const original = bind(model, active, path, before).rows[0].identity;
    original.collapsed = true;
    original.anchor = 'previous-heading';
    if (provisional) model.advance(active, edit);
    const painted = bind(model, active, path, after, { edit });
    assert.deepEqual(states(painted), expected, JSON.stringify({ transition, provisional }));
    assert.strictEqual(painted.rows[survivor].identity, original);
    assert.equal(painted.rows[survivor].identity.anchor, 'previous-heading');
  }
}
console.log('PASS exact ATX indentation edits, rank changes and quote prefix spelling retain only the surviving fold');

{
  const before = '\uFEFF   ## Same\n\nOld body.\n\n## Same\n\nOther body.\n';
  for (const [insert, expected] of [['#', true], ['#####', false]]) {
    const active = {};
    const old = bind(model, active, path, before);
    const [survivor, sibling] = old.rows.map(row => row.identity);
    Object.assign(survivor, { collapsed: true, anchor: 'original-duplicate' });
    sibling.anchor = 'other-duplicate';
    const after = before.slice(0, 3) + insert + before.slice(4);
    model.advance(active, { before, after, from: 3, to: 4, end: 3 + insert.length });
    const painted = bind(model, active, path, after);
    assert.strictEqual(painted.rows.at(-1).identity, sibling);
    assert.equal(sibling.anchor, 'other-duplicate');
    assert.equal(sibling.collapsed, false);
    if (expected) {
      assert.strictEqual(painted.rows[0].identity, survivor);
      assert.deepEqual(survivor, { collapsed: true, anchor: 'original-duplicate' });
    } else assert.equal(painted.rows.length, 1, 'a seven-hash run is not an ATX heading');
  }
}
console.log('PASS replacing BOM-prefixed indentation with a hash keeps only the surviving H3 fold and anchor');

const setextOwner = {}, setextPath = 'setext.md';
const setextSource = 'Original\n--------\n\nBody.\n';
const setextDraft = 'Renamed title\n--------\n\nBody.\n';
const originalSetext = bind(model, setextOwner, setextPath, setextSource).rows[0].identity;
originalSetext.collapsed = true;
originalSetext.anchor = 'original';
model.advance(setextOwner, { before: setextSource, after: setextDraft, from: 0, to: 8, end: 13 });
const renamedSetext = bind(model, setextOwner, setextPath, setextDraft);
assert.deepEqual(states(renamedSetext), [true]);
assert.strictEqual(renamedSetext.rows[0].identity, originalSetext);
assert.equal(renamedSetext.rows[0].identity.anchor, 'original');
const newUnderline = setextDraft.replace('--------', '========');
model.advance(setextOwner, { before: setextDraft, after: newUnderline, from: 14, to: 22, end: 22 });
assert.deepEqual(states(bind(model, setextOwner, setextPath, newUnderline)), [false]);
console.log('PASS Setext title replacement keeps the exact fold and anchor but replacing its underline does not');

const multilineSetext = 'First line\n' + setextSource;
const multilineOwner = {};
const oldMultiline = bind(model, multilineOwner, setextPath, multilineSetext);
oldMultiline.rows[0].identity.collapsed = true;
const changedTitle = multilineSetext.replace('Original', 'New title\nSubtitle');
model.advance(multilineOwner, { before: multilineSetext, after: changedTitle, from: 11, to: 19, end: 29 });
assert.strictEqual(bind(model, multilineOwner, setextPath, changedTitle).rows[0].identity,
  oldMultiline.rows[0].identity);
const splitTitle = changedTitle.replace('New title\n', 'New title\n\n');
model.advance(multilineOwner, { before: changedTitle, after: splitTitle, from: 21, to: 21, end: 22 });
assert.deepEqual(states(bind(model, multilineOwner, setextPath, splitTitle)), [false]);
console.log('PASS a Setext rename can add a title line but cannot give its fold to a split heading');

const disjoint = 'Prelude.\n\n' + lf.replace('Final text.', 'New final text.');
const moved = bind(model, owner, path, disjoint);
assert.deepEqual(states(moved), [false, true, true, true]);
assert.strictEqual(moved.rows[3].identity, original.rows[3].identity);
console.log('PASS disjoint source changes keep the untouched section identities');

const twinOwner = {}, twins = '## Same\n\n- todo\n\n'.repeat(2);
const twinBaseline = bind(model, twinOwner, 'twins.md', twins);
twinBaseline.rows[1].identity.collapsed = true;
assert.deepEqual(states(bind(model, twinOwner, 'twins.md', 'Introduction\n\n' + twins)), [false, true]);
assert.deepEqual(states(bind(model, twinOwner, 'twins.md', 'Introduction\n\n' +
  twins.replace('- todo', '- done'))), [false, true]);
assert.equal(bind(model, twinOwner, 'twins.md', 'Introduction\n\n' + twins).rows[1].identity,
  twinBaseline.rows[1].identity);
console.log('PASS nonoverlapping source edges retain identical duplicate headings');

const swapOwner = {}, swapPath = 'distinct-body-context.md';
const stableA = '## Same\n\nFirst.\n\nAlpha stays.\n\n';
const stableB = '## Same\n\nOther.\n\nBeta stays.\n\n';
const stable = bind(model, swapOwner, swapPath, stableA + stableB);
stable.rows[1].identity.collapsed = true;
const swapped = bind(model, swapOwner, swapPath, stableA.replace('First.', 'Other.') +
  stableB.replace('Other.', 'First.'));
assert.deepEqual(states(swapped), [false, true]);
assert.equal(swapped.rows[0].identity, stable.rows[0].identity);
console.log('PASS swapping section openers does not swap duplicate folds');

const combinedOwner = {}, combinedPath = 'disjoint-delete.md';
const combinedStart = bind(model, combinedOwner, combinedPath, lf);
combinedStart.rows[1].identity.collapsed = true;
const combined = bind(model, combinedOwner, combinedPath, after.replace('Final text.', 'Later change.'));
assert.equal(combined.rows[0].identity, combinedStart.rows[1].identity);
assert.deepEqual(states(combined), [true, false, false]);
console.log('PASS disjoint delete-first cannot adopt the expanded duplicate at the common prefix');

const rapid = {}, rapidPath = 'pre-paint.md';
const beforePaint = bind(model, rapid, rapidPath, crlf, { saved: true });
beforePaint.rows[1].identity.collapsed = true;
model.advance(rapid, { before: lf, after, from: 0, to: first.length, end: 0 });
const formatted = after.replace('## Same', '## **Same**');
model.advance(rapid, { before: after, after: formatted, from: 3, to: 7, end: 11 });
const inFlight = model.snapshot(rapid, formatted);
const newer = 'Draft.\n\n' + formatted;
model.advance(rapid, { before: formatted, after: newer, from: 0, to: 0, end: 'Draft.\n\n'.length });
const durable = model.saved(rapid, formatted, inFlight);
assert.strictEqual(durable.rows[0].identity, beforePaint.rows[1].identity);
assert.deepEqual(states(bind(model, rapid, rapidPath, formatted, { restore: durable })), [true, false, false]);
console.log('PASS Save retains exact fold ownership even when a newer edit skips its paint');

for (const receipt of ['before-paint', 'after-paint', 'after-newer-edit']) {
  const pendingOwner = {}, pendingPath = 'save-new-heading.md';
  const savedSource = first + second;
  const old = bind(model, pendingOwner, pendingPath, first, { saved: true });
  old.rows[0].identity.collapsed = true;
  model.advance(pendingOwner, { before: first, after: savedSource, from: first.length,
    to: first.length, end: savedSource.length });
  const checkpoint = model.snapshot(pendingOwner, savedSource);
  assert.equal(checkpoint.rows.length, 1, 'Save was requested before the new heading painted');
  if (receipt === 'before-paint') model.saved(pendingOwner, savedSource, checkpoint);
  const painted = bind(model, pendingOwner, pendingPath, savedSource, { saved: receipt === 'before-paint' });
  if (receipt === 'after-paint') model.saved(pendingOwner, savedSource, checkpoint);
  painted.rows[1].identity.collapsed = true;
  const changedDraft = savedSource.replace('Second body.', 'An unrelated change.');
  bind(model, pendingOwner, pendingPath, changedDraft);
  if (receipt === 'after-newer-edit') model.saved(pendingOwner, savedSource, checkpoint);
  const discardedDraft = bind(model, pendingOwner, pendingPath, savedSource, { restore: checkpoint });
  assert.deepEqual(states(discardedDraft), [true, true]);
  assert.strictEqual(discardedDraft.rows[1].identity, painted.rows[1].identity);
}
console.log('PASS Discard restores the fold of a saved heading that first painted after the Save request');

const recreated = {}, recreatedPath = 'save-recreated.md', savedRevision = first + second;
const beforeSave = bind(model, recreated, recreatedPath, first, { saved: true });
beforeSave.rows[0].identity.collapsed = true;
model.advance(recreated, { before: first, after: savedRevision, from: first.length, to: first.length,
  end: savedRevision.length });
const captured = model.snapshot(recreated, savedRevision);
assert.equal(captured.partial, true);
model.advance(recreated, { before: savedRevision, after: second, from: 0, to: first.length, end: 0 });
model.advance(recreated, { before: second, after: savedRevision, from: 0, to: 0, end: first.length });
assert.deepEqual(model.snapshot(recreated, savedRevision).rows, [], 'the recreated revision has no surviving identities');
const recreatedPaint = bind(model, recreated, recreatedPath, savedRevision, {
  pendingCheckpoints: [captured], editorSource: savedRevision,
});
assert.deepEqual(states(recreatedPaint), [false, false]);
assert.equal(captured.partial, false);
assert.deepEqual(states(captured), [true, false]);
assert.strictEqual(captured.rows[0].identity, beforeSave.rows[0].identity);
console.log('PASS the first Save paint cannot retake a manually recreated heading with identical bytes');

{
  const untouched = recreatedPaint.rows[1].identity;
  assert.strictEqual(untouched, captured.rows[1].identity, 'first paint shares the untouched saved heading');
  Object.assign(untouched, { collapsed: true, anchor: 'untouched' });
  model.saved(recreated, savedRevision, captured);
  model.retire(recreated, recreatedPath, savedRevision);
  const reopened = bind(model, {}, recreatedPath, savedRevision, { saved: true });
  assert.strictEqual(reopened.rows[0].identity, beforeSave.rows[0].identity);
  assert.strictEqual(reopened.rows[1].identity, untouched);
  assert.deepEqual(reopened.rows[1].identity, { collapsed: true, anchor: 'untouched' });

  const active = {};
  bind(model, active, path, first, { saved: true });
  model.advance(active, { before: first, after: savedRevision, from: first.length,
    to: first.length, end: savedRevision.length });
  const pendingSave = model.snapshot(active, savedRevision);
  model.advance(active, { before: savedRevision, after: first, from: first.length,
    to: savedRevision.length, end: first.length });
  model.advance(active, { before: first, after: savedRevision, from: first.length,
    to: first.length, end: savedRevision.length });
  const painted = bind(model, active, path, savedRevision, { pendingCheckpoints: [pendingSave], editorSource: savedRevision });
  assert.notStrictEqual(painted.rows[1].identity, pendingSave.rows[1].identity,
    'equal bytes do not share an identity if the unpainted heading was itself recreated');
}
console.log('PASS an equal-byte first paint shares only the untouched new saved fold and anchor');

{
  const active = {};
  const saved = bind(model, active, path, first, { saved: true });
  saved.rows[0].identity.collapsed = true;
  saved.rows[0].identity.anchor = 'saved-before-preview';
  model.advance(active, { before: first, after: '', from: 0, to: first.length, end: 0 });
  bind(model, active, path, first, { saved: true, editorSource: '' });
  assert.deepEqual(model.snapshot(active, '').rows, []);
  model.advance(active, { before: '', after: first, from: 0, to: 0, end: first.length });
  const painted = bind(model, active, path, first, { saved: true, editorSource: first });
  assert.notStrictEqual(painted.rows[0].identity, saved.rows[0].identity);
  assert.deepEqual(painted.rows[0].identity, { collapsed: false, anchor: '' });
}
console.log('PASS a stale preview cannot resurrect the fold of an equal-byte recreation');

const unopened = {}, unopenedPath = 'save-before-retirement.md';
const unopenedBaseline = bind(model, unopened, unopenedPath, first, { saved: true });
unopenedBaseline.rows[0].identity.collapsed = true;
model.advance(unopened, { before: first, after: savedRevision, from: first.length, to: first.length,
  end: savedRevision.length });
const unpainted = model.snapshot(unopened, savedRevision);
assert.equal(unpainted.partial, true);
model.saved(unopened, savedRevision, unpainted);
model.retire(unopened, unopenedPath, savedRevision);
const reopenedOwner = {};
const reopenedPartial = bind(model, reopenedOwner, unopenedPath, savedRevision, { saved: true });
assert.deepEqual(states(reopenedPartial), [true, false]);
assert.strictEqual(reopenedPartial.rows[0].identity, unopenedBaseline.rows[0].identity);
model.advance(reopenedOwner, { before: savedRevision, after: second, from: 0, to: first.length, end: 0 });
assert.equal(model.snapshot(reopenedOwner, second)?.partial, true);
console.log('PASS reopening an unpainted saved checkpoint establishes live exact-edit ownership');

const background = {}, backgroundPath = 'background.md';
const bg = bind(model, background, backgroundPath, lf, { saved: true });
bg.rows[0].identity.collapsed = true;
bind(model, background, backgroundPath, draft).rows[0].identity.collapsed = true;
model.retire(background, backgroundPath, lf);
assert.deepEqual(states(bind(model, owner, path, disjoint)), [false, true, true, true]);
assert.deepEqual(states(bind(model, {}, backgroundPath, crlf, { saved: true })), [true, false, false, false]);
console.log('PASS retiring a background draft caches only its saved identity and leaves the active document alone');

let latest;
for (let wave = 0; wave < 3; wave++) {
  for (let i = 0; i < 30; i++) {
    const transient = {};
    latest = `churn-${wave}-${i}.md`;
    bind(model, transient, latest, lf, { saved: true }).rows[2].identity.collapsed = true;
    model.retire(transient, latest, lf);
  }
  assert.deepEqual(states(bind(model, {}, `churn-${wave}-0.md`, lf)), [false, false, false, false]);
  assert.deepEqual(states(bind(model, {}, latest, lf)), [false, false, true, false]);
  assert.deepEqual(states(bind(model, owner, path, disjoint)), [false, true, true, true]);
}
console.log('PASS repeated reopen-cache churn evicts old closed documents without losing live folds');

const oversized = {};
const large = lf + '\n' + 'x'.repeat(2 * 1024 * 1024);
bind(model, oversized, 'oversized.md', large, { saved: true }).rows[1].identity.collapsed = true;
model.retire(oversized, 'oversized.md', large);
assert.deepEqual(states(bind(model, {}, 'oversized.md', large)), [false, false, false, false]);
console.log('PASS a single oversized closed source cannot exceed the cache budget');

const retainedSource = lf + '\n' + 'x'.repeat(800 * 1024);
for (let i = 0; i < 3; i++) {
  const active = {}, activePath = `heavy-${i}.md`;
  bind(model, active, activePath, retainedSource, { saved: true }).rows[1].identity.collapsed = true;
  model.retire(active, activePath, retainedSource);
}
assert.equal(bind(model, {}, 'heavy-0.md', retainedSource).rows[1].identity.collapsed, false);
assert.equal(bind(model, {}, 'heavy-2.md', retainedSource).rows[1].identity.collapsed, true);
console.log('PASS the byte budget evicts accumulated closed sources below the entry limit');

const aliasCache = create(), shortSource = '## Short\n\nBody.\n';
const titleSize = 800 * 1024;
for (let i = 0; i < 3; i++) {
  const active = {}, activePath = `alias-${i}.md`;
  const longTitle = String(i).repeat(titleSize);
  const longSource = shortSource.replace('Short', longTitle);
  const old = bind(aliasCache, active, activePath, longSource, { saved: true });
  old.rows[0].identity.anchor = longTitle;
  old.rows[0].identity.collapsed = true;
  aliasCache.advance(active, { before: longSource, after: shortSource, from: 3, to: 3 + titleSize, end: 8 });
  const shortened = bind(aliasCache, active, activePath, shortSource, { saved: true });
  assert.strictEqual(shortened.rows[0].identity, old.rows[0].identity);
  assert.equal(shortened.rows[0].identity.anchor, longTitle);
  aliasCache.retire(active, activePath, shortSource);
}
const closedFolds = [0, 2].map(i => bind(aliasCache, {}, `alias-${i}.md`, shortSource).rows[0].identity.collapsed);
const aliasEvicted = !closedFolds[0] && closedFolds[1];
console.log(`${aliasEvicted ? 'PASS' : 'FAIL'} the byte budget includes retained aliases after heading titles shrink${aliasEvicted ? '' : '  -> ' + JSON.stringify(closedFolds)}`);
const outcomes = [aliasEvicted];
function check(name, run) {
  try {
    run();
    console.log(`PASS ${name}`);
    outcomes.push(true);
  } catch (error) {
    console.log(`FAIL ${name}  -> ${error.message.replace(/\s+/g, ' ')}`);
    console.error(error.stack);
    outcomes.push(false);
  }
}
function splice(model, owner, before, from, to, insert) {
  const after = before.slice(0, from) + insert + before.slice(to);
  model.advance(owner, { before, after, from, to, end: from + insert.length });
  return after;
}

const markerDeletionSource = '> ## Same\n>\n> First body.\n>\n> ## Same\n>\n> Second body.\n';
const markerDeletionResult = '> ## Same\n>\n> Second body.\n';
check('quoted marker deletion rebases the surviving fold and alias in exact draft and direct paint', () => {
  const before = markerDeletionSource, after = markerDeletionResult;
  assert.equal(before.indexOf('## Same'), 2);
  assert.equal(before.lastIndexOf('## Same'), 30);
  assert.equal(before.slice(0, 2) + before.slice(30), after);
  const edit = { before, after, from: 2, to: 30, end: 2 };
  for (const provisional of [true, false]) {
    const model = create(), owner = {};
    const original = bind(model, owner, path, before);
    assert.deepEqual(original.rows.map(row => row.start), [2, 30]);
    const [removed, retained] = original.rows.map(row => row.identity);
    removed.anchor = 'first';
    Object.assign(retained, { anchor: 'second', collapsed: true });
    if (provisional) {
      model.advance(owner, edit);
      const draft = model.snapshot(owner, after);
      assert.equal(draft.partial, true);
      assert.deepEqual(draft.rows.map(row => [row.start, row.end]), [[2, 9]]);
      assert.strictEqual(draft.rows[0].identity, retained);
    }
    const painted = bind(model, owner, path, after, { edit });
    assert.deepEqual(painted.rows.map(row => row.body), [['> Second body.']]);
    assert.strictEqual(painted.rows[0].identity, retained);
    assert.deepEqual(retained, { collapsed: true, anchor: 'second' });
    const undone = bind(model, owner, path, before, { restore: original });
    assert.strictEqual(undone.rows[0].identity, removed);
    assert.strictEqual(undone.rows[1].identity, retained);
    assert.strictEqual(bind(model, owner, path, after, { restore: painted }).rows[0].identity, retained);
  }
});
check('quoted near misses do not adopt the surviving duplicate fold or alias', () => {
  const before = markerDeletionSource;
  for (const [source, from, to, insert, expected] of [
    [before, 3, 31, '', markerDeletionResult],
    [before, 2, 31, '', '> # Same\n>\n> Second body.\n'],
    [before, 2, 30, ' ', '>  ## Same\n>\n> Second body.\n'],
    [before.replace('> ## Same', '>  ## Same'), 3, 31, '', '>  ## Same\n>\n> Second body.\n'],
  ]) {
    const model = create(), owner = {};
    const original = bind(model, owner, path, source);
    assert.equal(original.rows.length, 2);
    for (const [i, row] of original.rows.entries()) Object.assign(row.identity, { collapsed: true, anchor: `old-${i}` });
    const after = splice(model, owner, source, from, to, insert);
    assert.equal(after, expected);
    const painted = bind(model, owner, path, after);
    assert.equal(painted.rows.length, 1);
    assert.notStrictEqual(painted.rows[0].identity, original.rows[0].identity);
    assert.notStrictEqual(painted.rows[0].identity, original.rows[1].identity);
    assert.deepEqual(painted.rows[0].identity, { collapsed: false, anchor: '' });
  }
});

for (const exit of ['Discard', 'Close']) {
  check(`${exit} from a painted newer draft retains the first-painted saved sibling`, () => {
    const model = create(), owner = {}, openPath = `${exit}.md`;
    const original = bind(model, owner, openPath, first, { saved: true }).rows[0].identity;
    Object.assign(original, { collapsed: true, anchor: 'original-duplicate' });
    const saved = splice(model, owner, first, first.length, first.length, second);
    const checkpoint = model.snapshot(owner, saved);
    assert.ok(checkpoint.partial && checkpoint.rows.length === 1);
    model.saved(owner, saved, checkpoint);
    const removed = splice(model, owner, saved, 0, first.length, '');
    const live = splice(model, owner, removed, 0, 0, first);
    const draft = splice(model, owner, live, live.length, live.length, 'Temporary.\n');
    const painted = bind(model, owner, openPath, draft, { editorSource: draft });
    assert.notStrictEqual(painted.rows[0].identity, original);
    assert.ok(checkpoint.partial, 'saved source never painted');
    const sibling = painted.rows[1].identity;
    Object.assign(sibling, { collapsed: true, anchor: 'untouched-saved-alias' });
    if (exit === 'Discard') {
      // Discard can arrive before a subsequent exact edit reaches the preview.
      // The visible draft still owns the untouched fold; current no longer can.
      const later = splice(model, owner, draft, first.length, saved.length, '');
      assert.equal(model.snapshot(owner, later).rows.length, 1);
    }
    if (exit === 'Close') model.retire(owner, openPath, saved);
    const restored = exit === 'Close' ? bind(model, {}, openPath, saved, { saved: true }) :
      bind(model, owner, openPath, saved, { restore: checkpoint });
    assert.strictEqual(restored.rows[0].identity, original, 'recreated duplicate must not capture the disk identity');
    assert.strictEqual(restored.rows[1].identity, sibling);
    assert.deepEqual(restored.rows[1].identity, { collapsed: true, anchor: 'untouched-saved-alias' });
  });
}

check('an earlier pending Save can retain a first-painted fold without adopting a later draft row', () => {
  const model = create(), owner = {};
  const baseline = bind(model, owner, path, first, { saved: true });
  const a = splice(model, owner, first, first.length, first.length, second);
  const checkpointA = model.snapshot(owner, a);
  const b = splice(model, owner, a, a.length, a.length, '## Only B\n\nOther body.\n');
  const checkpointB = model.snapshot(owner, b);
  assert.ok(checkpointA.partial && checkpointB.partial);
  const draft = bind(model, owner, path, b, { pendingCheckpoints: [checkpointB, checkpointA], editorSource: b });
  assert.strictEqual(model.snapshot(owner, first), baseline, 'a paint cannot install a pending checkpoint');
  const identityA = draft.rows[1].identity, identityB = draft.rows[2].identity;
  Object.assign(identityA, { collapsed: true, anchor: 'earlier-save' });
  Object.assign(identityB, { collapsed: true, anchor: 'failed-draft' });
  const saved = model.saved(owner, a, checkpointA);
  const later = splice(model, owner, b, first.length, a.length, '');
  const laterPaint = bind(model, owner, path, later);
  assert.deepEqual(laterPaint.rows.map(row => row.identity), [baseline.rows[0].identity, identityB]);
  const restored = bind(model, owner, path, a, { restore: saved });
  assert.strictEqual(saved, checkpointA);
  assert.strictEqual(restored.rows[1].identity, identityA);
  assert.deepEqual(restored.rows[1].identity, { collapsed: true, anchor: 'earlier-save' });
  assert.ok(restored.rows.every(row => row.identity !== identityB));
  assert.strictEqual(checkpointB.rows[2].identity, identityB);
});

check('changing only the separator after an authored heading keeps its own fold and alias', () => {
  const model = create(), owner = {};
  const tag = '<h2>Same</h2>';
  const source = `${tag}\n<p>First body.</p>\n${tag}\n<p>Second body.</p>`;
  const headings = [0, source.lastIndexOf(tag)].map(start => ({ start, end: start + tag.length, scope: '/html' }));
  const before = model.bind(owner, path, source, headings);
  Object.assign(before.rows[0].identity, { collapsed: true, anchor: 'first-authored' });
  const changed = source.replace('\n', ' ');
  const after = model.bind(owner, path, changed, headings);
  assert.deepEqual(after.rows.map(row => row.identity), before.rows.map(row => row.identity));
  assert.strictEqual(after.rows[0].identity, before.rows[0].identity);
});

check('appending the first adjacent HTML sibling retains the heading at the exact source edge', () => {
  const model = create(), owner = {}, source = '<h2>Same</h2>';
  const headings = [{ start: 0, end: source.length, scope: '/html' }];
  const before = model.bind(owner, path, source, headings);
  const identity = before.rows[0].identity;
  Object.assign(identity, { collapsed: true, anchor: 'original-html-anchor' });
  assert.deepEqual(before.rows[0].body, []);
  const after = model.bind(owner, path, source + '\n<p>Status: :star:</p>', headings);
  assert.deepEqual(after.rows[0].body, ['<p>Status: :star:</p>']);
  assert.strictEqual(after.rows[0].identity, identity);
  assert.deepEqual(after.rows[0].identity, { collapsed: true, anchor: 'original-html-anchor' });
});

check('EOF sibling appends retain every repeated authored fold and alias', () => {
  const tag = '<h2>Same</h2>', source = tag.repeat(3);
  const headings = Array.from({ length: 3 }, (_, i) =>
    ({ start: i * tag.length, end: (i + 1) * tag.length, scope: '/html' }));
  for (const tail of ['<p>Last body.</p>', '<p>Last body.</p>\n']) {
    const model = create(), owner = {};
    const before = model.bind(owner, path, source, headings);
    const identities = before.rows.map(row => row.identity);
    const states = identities.map((identity, i) => ({ anchor: `same-${i}`, collapsed: i !== 1 }));
    identities.forEach((identity, i) => Object.assign(identity, states[i]));
    assert.equal(new Set(identities).size, 3);
    assert.deepEqual(before.rows[2].body, []);
    const after = model.bind(owner, path, source + tail, headings);
    assert.equal(after.rows.length, headings.length);
    after.rows.forEach((row, i) => {
      assert.strictEqual(row.identity, identities[i]);
      assert.deepEqual(row.identity, states[i]);
    });
  }
});

check('non-exact append of an indistinguishable authored heading does not transfer aliases', () => {
  const tag = '<h2>Same</h2>', source = tag.repeat(2);
  const headings = [0, 1, 2].map(i => ({ start: i * tag.length, end: (i + 1) * tag.length, scope: '/html' }));
  const model = create(), owner = {};
  const before = model.bind(owner, path, source, headings.slice(0, 2));
  before.rows.forEach(({ identity }, i) => Object.assign(identity, { anchor: `same-${i}`, collapsed: true }));
  const after = model.bind(owner, path, source + tag, headings);
  assert.equal(after.rows.length, 3);
  assert.ok(after.rows.every(row => !row.identity.collapsed && row.identity.anchor === '' &&
    before.rows.every(old => old.identity !== row.identity)));
});

check('replacing a sibling immediately after the HTML close retains the unchanged unique fold', () => {
  const model = create(), owner = {}, tag = '<h2>Release</h2>';
  const headings = [{ start: 0, end: tag.length, scope: '/html' }];
  const before = model.bind(owner, path, tag + '\u2b50<p>Body</p>', headings);
  const identity = before.rows[0].identity;
  Object.assign(identity, { collapsed: true, anchor: 'original-html-anchor' });
  const after = model.bind(owner, path, tag + ':star:<p>Body</p>', headings);
  assert.strictEqual(after.rows[0].identity, identity);
  assert.deepEqual(after.rows[0].identity, { collapsed: true, anchor: 'original-html-anchor' });
});

check('authored section context keeps complete lines within the next heading and character limits', () => {
  const heading = '<h2>Same</h2>';
  const context = body => {
    const source = heading + body + heading;
    const headings = [0, heading.length + body.length].map(start =>
      ({ start, end: start + heading.length, scope: '/html' }));
    return create().bind({}, path, source, headings).rows.map(row => row.body);
  };
  const atBound = 'x'.repeat(1023);
  assert.deepEqual(context(atBound), [[atBound], []], 'complete fragment ending at the next heading');
  assert.deepEqual(context(atBound + '\ntrailing'), [[atBound], []], 'newline exactly at the character limit');
  assert.deepEqual(context(atBound + 'x\n'), [[], []], 'incomplete line is discarded, not truncated');
  assert.deepEqual(context('\n >> \none\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine'),
    [['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'], []]);
});

check('same-line authored section context and exact edits do not search document suffixes', () => {
  const file = require.resolve('../src/heading-folds');
  const context = { module: { exports: {} }, newlineUnits: 0, structuredClone };
  const instrument = `const indexOf = String.prototype.indexOf;
    String.prototype.indexOf = function (needle, from = 0) {
      const found = indexOf.call(this, needle, from);
      if (needle === '\\n') newlineUnits += Math.max(0, (found < 0 ? this.length : found + 1) - from);
      return found;
    };`;
  vm.runInNewContext(instrument + fs.readFileSync(file, 'utf8'), context, { filename: file });
  const heading = '<h2>Same</h2>', body = '<p>Body</p>', unit = heading + body;
  const receipts = [];
  for (const count of [16000, 32000, 64000]) {
    const source = unit.repeat(count);
    const headings = Array.from({ length: count }, (_, i) =>
      ({ start: i * unit.length, end: i * unit.length + heading.length, scope: '/html' }));
    const model = context.module.exports.create(), owner = {};
    context.newlineUnits = 0;
    const before = model.bind(owner, path, source, headings);
    assert.ok(before.rows.length === count && before.rows.every(row => row.body.length === 1 && row.body[0] === body));
    const paint = context.newlineUnits;
    context.newlineUnits = 0;
    const after = splice(model, owner, source, source.length, source.length, '!');
    const draft = model.bind(owner, path, after, headings);
    assert.ok(draft.rows.every((row, i) => row.identity === before.rows[i].identity));
    assert.equal(draft.rows.at(-1).body[0], body + '!');
    receipts.push({ count, paint, editAndPaint: context.newlineUnits, length: source.length });
  }
  assert.ok(receipts.every(({ paint, editAndPaint, length }) => paint > 0 && paint <= length &&
    editAndPaint > 0 && editAndPaint <= length), JSON.stringify(receipts));
});

check('BOM [3,4) rank change then title append before paint keeps only the surviving H3 identity', () => {
  const model = create(), owner = {};
  const before = '\uFEFF   ## Same\n\nOld body.\n\n## Same\n\nOther body.\n';
  const original = bind(model, owner, path, before);
  const [survivor, sibling] = original.rows.map(row => row.identity);
  Object.assign(survivor, { collapsed: true, anchor: 'original-alias' });
  const h3 = splice(model, owner, before, 3, 4, '#');
  assert.ok(h3.startsWith('\uFEFF  ### Same\n'));
  assert.equal(model.snapshot(owner, h3)?.partial, true);
  const at = h3.indexOf('\n');
  const appended = splice(model, owner, h3, at, at, 'x');
  assert.ok(appended.startsWith('\uFEFF  ### Samex\n'));
  const painted = bind(model, owner, path, appended);
  assert.strictEqual(painted.rows[0].identity, survivor);
  assert.deepEqual(survivor, { collapsed: true, anchor: 'original-alias' });
  assert.strictEqual(painted.rows[1].identity, sibling);
  assert.deepEqual(sibling, { collapsed: false, anchor: '' });
});

check('a draft-only parsed heading cannot install a saved fold inside a fenced block', () => {
  const model = create(), owner = {};
  const end = '```\n\n## Example\n\nBody.\n\n```\n';
  bind(model, owner, path, first, { saved: true });
  const saved = splice(model, owner, first, first.length, first.length, end);
  const checkpoint = model.snapshot(owner, saved);
  model.saved(owner, saved, checkpoint);
  const draft = splice(model, owner, saved, first.length, first.length + 5, '');
  const draftOnly = bind(model, owner, path, draft).rows[1].identity;
  Object.assign(draftOnly, { collapsed: true, anchor: 'draft-only' });
  const restored = model.bind(owner, path, saved,
    [{ scope: '', start: 0, end: '## Same'.length }], { restore: checkpoint });
  assert.equal(restored.rows.length, 1);
  assert.ok(!checkpoint.partial);
  const later = splice(model, owner, saved, first.length, first.length + 5, '');
  const newHeading = bind(model, owner, path, later).rows[1].identity;
  assert.notStrictEqual(newHeading, draftOnly);
  assert.deepEqual(newHeading, { collapsed: false, anchor: '' });
});

check('long typing sessions keep old provenance and share unaffected tree nodes', () => {
  const steps = 4096;
  let root = newOrigins(32);
  const original = root;
  const firstOrigin = originSpans(original, 0, 32);
  for (let i = 0; i < steps; i++) {
    const at = i % 2 ? root.length - 16 : 16;
    root = spliceOrigins(root, { from: at, to: at, end: at + 1 });
  }
  assert.deepEqual(originSpans(original, 0, 32), firstOrigin);
  assert.equal(root.length, 32 + steps);
  const remember = (node, set) => {
    set.add(node);
    if (node.left) {
      assert.ok(Math.abs(node.left.height - node.right.height) <= 1);
      remember(node.left, set);
      remember(node.right, set);
    }
  };
  const oldNodes = new Set(), newNodes = new Set();
  remember(root, oldNodes);
  assert.ok(oldNodes.size > steps, 'typing must create distinct source runs');
  const edited = spliceOrigins(root, { from: 17, to: 35, end: 21 });
  remember(edited, newNodes);
  assert.ok([...newNodes].filter(node => !oldNodes.has(node)).length <= 4 * root.height,
    'one splice must not copy the growing tree');
  assert.deepEqual(originSpans(edited, 0, 17), originSpans(root, 0, 17));
  assert.deepEqual(originSpans(edited, 21, edited.length), originSpans(root, 35, root.length));
  const joined = spliceOrigins(spliceOrigins(original, { from: 16, to: 16, end: 17 }),
    { from: 16, to: 17, end: 16 });
  assert.deepEqual(originSpans(joined, 0, 32), firstOrigin, 'a split and rejoin cannot change the provenance signature');
});

check('reversible typing does not fragment the saved provenance run', () => {
  const saved = newOrigins(2048);
  let live = saved;
  for (let at = 1; at <= 1024; at++) {
    live = spliceOrigins(live, { from: at, to: at, end: at + 1 });
    live = spliceOrigins(live, { from: at, to: at + 1, end: at });
  }
  assert.deepEqual(originSpans(live, 0, 2048), originSpans(saved, 0, 2048));
  assert.equal(live.height, 1, 'reversible edits must not increase the comparison work of a saved span');
});

check('interior recreation with surviving endpoints does not share the saved fold', () => {
  const model = create(), owner = {};
  bind(model, owner, path, first, { saved: true });
  const saved = splice(model, owner, first, first.length, first.length, second);
  const checkpoint = model.snapshot(owner, saved);
  model.saved(owner, saved, checkpoint);
  const interior = first.length + second.indexOf('Same') + 1;
  const edited = splice(model, owner, saved, interior, interior + 1, 'z');
  const recreatedBytes = splice(model, owner, edited, interior, interior + 1, 'a');
  const draft = splice(model, owner, recreatedBytes, recreatedBytes.length, recreatedBytes.length, 'Temporary.\n');
  assert.equal(draft.slice(0, saved.length), saved, 'only provenance differs inside the heading');
  const recreated = bind(model, owner, path, draft).rows[1].identity;
  Object.assign(recreated, { collapsed: true, anchor: 'recreated' });
  const restored = bind(model, owner, path, saved, { restore: checkpoint }).rows[1].identity;
  assert.notStrictEqual(restored, recreated);
  assert.deepEqual(restored, { collapsed: false, anchor: '' });
});

check('repeated previews with a partial Save do not traverse the growing draft title', () => {
  const file = require.resolve('../src/heading-folds');
  const source = fs.readFileSync(file, 'utf8');
  const visit = '    visit(node.origin, node.offset + start - at,';
  assert.ok(source.includes(visit), 'the counter must observe provenance leaf visits');
  const context = { module: { exports: {} }, visits: 0, structuredClone };
  vm.runInNewContext(source.replace(visit, '    visits++;\n' + visit), context, { filename: file });
  const model = context.module.exports.create(), owner = {};
  bind(model, owner, path, first, { saved: true });
  const saved = splice(model, owner, first, first.length, first.length, second);
  const checkpoint = model.snapshot(owner, saved);
  model.saved(owner, saved, checkpoint);
  const titleEnd = saved.indexOf('\n');
  let draft = saved;
  const edits = 512;
  for (let i = 0; i < edits; i++) {
    draft = splice(model, owner, draft, titleEnd + i, titleEnd + i, 'x');
    bind(model, owner, path, draft, { editorSource: draft });
  }
  assert.ok(checkpoint.partial, 'the saved source never painted');
  assert.ok(context.visits >= edits, 'the measured comparison ran on the preview path');
  assert.ok(context.visits <= 12 * edits, `expected bounded leaf visits, saw ${context.visits} for ${edits} paints`);
});

check('exact unpainted title edits do not copy growing heading keys', () => {
  const file = require.resolve('../src/heading-folds');
  const context = { module: { exports: {} }, longestSlice: 0, structuredClone };
  const instrument = `const slice = String.prototype.slice;
    String.prototype.slice = function (...args) {
      const value = slice.apply(this, args);
      longestSlice = Math.max(longestSlice, value.length);
      return value;
    };`;
  vm.runInNewContext(instrument + fs.readFileSync(file, 'utf8'), context, { filename: file });
  const model = context.module.exports.create(), owner = {};
  const original = bind(model, owner, path, first);
  const titleEnd = first.indexOf('\n');
  let draft = first;
  context.longestSlice = 0;
  for (let i = 0; i < 1024; i++) draft = splice(model, owner, draft, titleEnd + i, titleEnd + i, 'x');
  assert.ok(context.longestSlice > 0 && context.longestSlice <= 32,
    `expected only short prefix/splice slices before paint, saw ${context.longestSlice} code units`);
  assert.equal(model.snapshot(owner, draft).partial, true);
  assert.strictEqual(bind(model, owner, path, draft).rows[0].identity, original.rows[0].identity);
});

const passed = outcomes.filter(Boolean).length;
console.log(`=== ${passed} passed, ${outcomes.length - passed} failed ===`);
if (passed !== outcomes.length) process.exitCode = 1;
