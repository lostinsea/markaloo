'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const median = values => [...values].sort((a, b) => a - b)[2];
const entries = (obj, expected) => assert.deepEqual(Object.keys(obj).sort(), [...expected].sort());

// Hash only names and bytes: archive timestamps and npm extraction times are not runtime identity.
function tree(root, roots) {
  const files = [];
  function walk(rel) {
    const file = path.join(root, rel);
    const stat = fs.lstatSync(file);
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(file)) walk(`${rel}/${name}`);
    } else {
      assert.ok(stat.isFile(), `Not a regular file: ${rel}`);
      files.push([rel, hash(fs.readFileSync(file))]);
    }
  }
  for (const rel of roots) walk(rel);
  return hash(JSON.stringify(files.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));
}

function verify(manifestPath, directory) {
  const manifest = read(manifestPath);
  entries(manifest.arms, ['before', 'issue7', 'composed']);
  const labels = Array.from({ length: 6 }, (_, index) => [`H${index + 1}-strong`, `H${index + 1}-em`]).flat();
  entries(manifest.cases, labels);
  for (const [key, cap] of [['maxDomRatio', 0.04], ['maxRafRatio', 0.06]]) {
    assert.ok(Number.isFinite(manifest[key]) && manifest[key] > 0 && manifest[key] <= cap, `Invalid C07 ${key}`);
  }
  const manifestSha256 = hash(fs.readFileSync(manifestPath));
  const receipt = read(path.join(directory, 'receipt.json'));
  assert.equal(receipt.manifestSha256, manifestSha256);
  assert.match(receipt.runId, /^[0-9a-f]{32}$/);
  assert.equal(receipt.guest.networkAdapters, 0);
  assert.match(receipt.guest.cpu, /\S/);
  assert.ok(Number.isInteger(receipt.guest.logicalProcessors) && receipt.guest.logicalProcessors > 0);
  assert.match(receipt.guest.os, /^10\.0\.\d+\.0$/);
  for (const key of ['sandboxId', 'epoch']) assert.match(receipt.guest[key], /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/);
  assert.ok(Array.isArray(receipt.guest.video.adapters) && receipt.guest.video.adapters.length > 0);
  assert.ok(receipt.guest.video.adapters.every(name => typeof name === 'string' && /\S/.test(name)));
  assert.equal(receipt.guest.video.virtualGpu, true);
  assert.ok(Number.isFinite(receipt.guest.video.refreshHz) && receipt.guest.video.refreshHz >= 60);
  assert.ok(receipt.guest.video.width >= manifest.config.width && receipt.guest.video.height >= manifest.config.height);
  entries(receipt.arms, Object.keys(manifest.arms));
  const reports = {};
  for (const [arm, pin] of Object.entries(manifest.arms)) {
    const file = path.join(directory, `${arm}.json`);
    const attestation = receipt.arms[arm];
    assert.equal(attestation.exitCode, 0, `${arm} process exit`);
    assert.equal(attestation.reportSha256, hash(fs.readFileSync(file)), `${arm} report hash`);
    const report = reports[arm] = read(file);
    assert.equal(report.manifestSha256, manifestSha256);
    assert.equal(report.runId, receipt.runId);
    assert.equal(report.arm, arm);
    assert.equal(report.baselineCommit, manifest.arms.before.commit);
    assert.equal(report.packaged, false);
    assert.equal(report.mode, arm === 'before' ? '--heading-format-baseline' : '--heading-format-stress');
    assert.equal(report.fixtureHash, manifest.fixture.sha256);
    assert.deepEqual(report.inputs, manifest.inputs);
    assert.deepEqual(report.cases, manifest.cases);
    assert.deepEqual(report.config, manifest.config);
    assert.deepEqual(attestation.video, receipt.guest.video, `${arm} guest video configuration`);
    assert.deepEqual(report.display, reports.before.display, `${arm} Electron display configuration`);
    assert.ok(Number.isFinite(report.display.scaleFactor) && report.display.scaleFactor > 0 &&
      report.display.width >= report.config.width && report.display.height >= report.config.height);
    assert.match(report.display.gpuCompositing, /\S/);
    assert.deepEqual(report.runtime, { ...manifest.runtime, windows: receipt.guest.os.split('.').slice(0, 3).join('.') });
    assert.deepEqual(report.identity, {
      ...pin, dependencySha256: manifest.dependencySha256, electronZipSha256: manifest.electronZipSha256,
      nodeSha256: manifest.nodeSha256, driverSha256: manifest.driverSha256,
      checkSha256: manifest.checkSha256, vendoredSha256: attestation.vendoredSha256,
    });
    assert.equal(attestation.vendoredSha256, manifest.vendoredSha256, `${arm} generated resources`);
    assert.equal(report.warmupCount, 1);
    assert.equal(report.sampleCount, 5);
    for (const key of ['warmups', 'samples', 'medians', 'nextRafMedians']) entries(report[key], labels);
    for (const label of labels) {
      const rows = report.samples[label];
      assert.ok(Array.isArray(rows) && rows.length === 5, `${arm} ${label} sample count`);
      for (const [rep, row] of [report.warmups[label], ...rows].entries()) {
        const where = `${arm} ${label} repetition ${rep}`;
        assert.equal(row.rep, rep, where);
        assert.equal(row.trusted, true, where);
        assert.ok(Number.isFinite(row.ms) && row.ms > 0 && row.ms <= 10000 &&
          Number.isFinite(row.nextRafMs) && row.nextRafMs >= row.ms && row.nextRafMs <= 10000, where);
        const fields = ['rep', 'trusted', 'ms', 'nextRafMs', 'retained', 'renders'];
        if (arm === 'before') {
          assert.equal(row.retained, false, where);
          assert.ok(Number.isSafeInteger(row.renders) && row.renders > 0, where);
          for (const key of ['source', 'preview']) {
            fields.push(key, `${key}Calls`);
            assert.ok(Number.isFinite(row[key]) && row[key] > 0 && row[key] <= row.nextRafMs, where);
            assert.ok(Number.isSafeInteger(row[`${key}Calls`]) && row[`${key}Calls`] > 0, where);
          }
        } else {
          assert.equal(row.retained, true, where);
          assert.equal(row.renders, 0, where);
        }
        entries(row, fields);
      }
      assert.equal(report.medians[label], median(rows.map(row => row.ms)));
      assert.equal(report.nextRafMedians[label], median(rows.map(row => row.nextRafMs)));
    }
  }
  const failures = [];
  for (const arm of Object.keys(reports).filter(arm => arm !== 'before')) {
    for (const label of labels) {
      const { before } = reports;
      const after = reports[arm];
      const base = before.medians[label], candidate = after.medians[label];
      const baseRaf = before.nextRafMedians[label], candidateRaf = after.nextRafMedians[label];
      if (candidate / base > manifest.maxDomRatio || candidateRaf / baseRaf > manifest.maxRafRatio) {
        failures.push(`${arm} ${label}: DOM ${candidate / base}, next RAF ${candidateRaf / baseRaf}`);
      }
      console.log(`${arm} ${label}: DOM ${base.toFixed(1)} -> ${candidate.toFixed(1)} ms; ` +
        `next RAF ${baseRaf.toFixed(1)} -> ${candidateRaf.toFixed(1)} ms`);
    }
  }
  assert.deepEqual(failures, [], 'C07 paired speedup gates');
}

const [command, root, ...args] = process.argv.slice(2);
if (command === 'tree' && root && args.length) console.log(tree(root, args));
else if (command === 'verify' && root && args.length === 1) verify(root, args[0]);
else throw new Error('Use tree ROOT PATH... or verify MANIFEST RECEIPT_DIRECTORY');
