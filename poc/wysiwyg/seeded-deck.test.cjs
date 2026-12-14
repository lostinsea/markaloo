'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { deck, difference, diagrams, hash, minimumBytes, seededFlag } = require('./seeded-deck.cjs');
const prepareSeeded = require('./seeded-replay.cjs');

test('a seed fixes exact bytes, layout, and operations; a different seed permutes both decks', () => {
  const first = deck(429208101);
  const other = deck(3075113423);
  assert.deepEqual(deck(first.seed), first);
  assert.notEqual(first.sha256, other.sha256);
  assert.notDeepEqual(first.blocks.map(b => b.kind), other.blocks.map(b => b.kind));
  assert.notDeepEqual(first.operations, other.operations);
  for (const model of [first, other, deck(first.seed, true)]) {
    assert.equal(hash(Buffer.from(model.source)), model.sha256);
    assert.equal(Buffer.byteLength(model.source), model.bytes);
    assert.equal(model.bytes >= minimumBytes, !model.small);
    assert.equal(model.source.charCodeAt(0), 0xFEFF);
    assert.match(model.source, /\r\n/);
    assert.match(model.source, /(?<!\r)\n/);
    assert.deepEqual(model.blocks.filter(b => b.kind.startsWith('mermaid:')).map(b => b.kind.slice(8)).sort(),
      Object.keys(diagrams).filter(name => name !== 'state').sort());
    const legacy = model.blocks.filter(b => b.kind === 'legacy-state-literal');
    assert.equal(legacy.length, 1);
    assert.equal(model.source.slice(legacy[0].from, legacy[0].to).replaceAll('\r\n', '\n'),
      '```text\n' + diagrams.state + '\n```');
    for (const [index, band] of ['beginning', 'middle', 'end'].entries()) {
      const byBand = model.blocks.filter(b => b.band === band);
      assert.equal(byBand.filter(b => b.kind === 'probe').length, index === 0 ? 7 : 6);
      for (const kind of ['tables', 'mermaid-duplicate', 'paragraphs']) {
        const { from, to } = byBand.find(b => b.kind === kind);
        const slice = model.source.slice(from, to);
        const firstHalf = slice.slice(0, Math.floor(slice.length / 2));
        assert.ok(slice.endsWith(firstHalf.trimEnd()), `duplicate ${kind} in ${band} is genuinely identical`);
      }
    }
  }
});

test('a malformed or mixed seed invocation cannot fall through to another suite', () => {
  assert.equal(seededFlag(['--table-main']), undefined);
  assert.equal(seededFlag(['--seeded-large=429208101', '--seeded-small']), '--seeded-large=429208101');
  assert.throws(() => seededFlag(['--seeded-prefix=2']), /requires --seeded-large/);
  assert.throws(() => seededFlag(['--seeded-large', '429208101']), /Invalid seeded option/);
  assert.throws(() => seededFlag(['--seeded=42']), /Invalid seeded option/);
  assert.throws(() => seededFlag(['--seeded_large=42']), /Invalid seeded option/);
  assert.throws(() => seededFlag(['--seeded-large=42', '--seeded-large=43']), /Duplicate seeded option/);
  assert.throws(() => seededFlag(['--seeded-large=42', '--table-main']), /cannot be combined/);
});

test('the failure splice preserves BOM, mixed newlines and a change at EOF', () => {
  const original = '\uFEFFalpha\r\nbeta\nend';
  for (const candidate of ['\uFEFFalpha\r\nbEta\nend', original + '\r\n', original.slice(0, -1), original]) {
    const { from, to, removed, insert } = difference(original, candidate);
    assert.equal(original.slice(from, to), removed);
    assert.equal(original.slice(0, from) + insert + original.slice(to), candidate);
  }
});

test('frozen replay rejects non-receipts, changed input bytes and failure reproduction on another runner', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seeded-replay-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'seed-replay.json');
  const flag = '--seeded-large=9';
  const argv = [flag, '--seeded-small'];
  const frozen = [...argv, `--seeded-receipt=${file}`];
  fs.writeFileSync(file, 'null');
  assert.throws(() => prepareSeeded(dir, flag, frozen), /requires a receipt object/);
  const replay = prepareSeeded(dir, flag, argv);
  replay.recordFailure(new Error('sentinel'));
  const receipt = JSON.parse(fs.readFileSync(file));
  fs.writeFileSync(file, JSON.stringify({ ...receipt, runner: 'old runner' }));
  assert.throws(() => prepareSeeded(dir, flag, [...frozen, `--seeded-reproduce=${receipt.failure.signature}`]),
    /requires the same runner bytes/);
  fs.appendFileSync(path.join(dir, 'seed-original.md'), 'tampered');
  assert.throws(() => prepareSeeded(dir, flag, frozen), /frozen input bytes match/);
});

test('startup and capture timeouts retain distinct evidence and preserve the first failure', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seeded-watchdog-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const flag = '--seeded-large=9';
  const read = () => JSON.parse(fs.readFileSync(path.join(dir, 'seed-replay.json')));
  const stalled = prepareSeeded(dir, flag, [flag, '--seeded-small']);
  stalled.watchdog();
  assert.equal(read().failure.checkpoint, 'startup');
  assert.match(read().failure.message, /watchdog expired/);
  const failed = prepareSeeded(dir, flag, [flag, '--seeded-small']);
  const atSite = line => Object.assign(new Error('startup failed'), {
    stack: `Error: startup failed\n    at wait (markaloo-check.cjs:63:9)\n    at async start (markaloo-check.cjs:${line}:1)`,
  });
  failed.recordFailure(atSite(91));
  const original = read().failure;
  failed.watchdog();
  assert.deepEqual(read().failure, { ...original, captureTimedOut: true });
  const file = path.join(dir, 'seed-replay.json');
  const other = prepareSeeded(dir, flag,
    [flag, '--seeded-small', `--seeded-receipt=${file}`, `--seeded-reproduce=${original.signature}`]);
  other.recordFailure(atSite(92));
  assert.equal(read().failure.sameFailure, false);
});
