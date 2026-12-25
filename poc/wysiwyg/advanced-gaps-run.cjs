'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { cases, setup, hash, stats, checkManifest } = require('./advanced-gaps.cjs');
const canonical = process.env.MARKALOO_VISUAL_MANUAL_STRESS, executable = process.env.MARKALOO_PREVIEW_EXE;
const evidence = process.env.MARKALOO_ADVANCED_EVIDENCE;
if (![canonical, executable, evidence].every(value => value && path.isAbsolute(value))) {
  throw new Error('Set MARKALOO_VISUAL_MANUAL_STRESS, MARKALOO_PREVIEW_EXE and MARKALOO_ADVANCED_EVIDENCE to absolute paths');
}
checkManifest(path.dirname(canonical));
const selected = process.env.MARKALOO_ADVANCED_CASES?.split(',') || cases.map(item => item.id);
const zooms = (process.env.MARKALOO_ADVANCED_ZOOMS || '140,100').split(',').map(Number);
const rounds = Number(process.env.MARKALOO_ADVANCED_ROUNDS || 5);
assert.ok(rounds >= 5); assert.ok(zooms.every(zoom => [100, 140].includes(zoom)));
for (const id of selected) assert.ok(cases.some(item => item.id === id), id);
const fixture = fs.readFileSync(canonical, 'utf8');
fs.mkdirSync(evidence, { recursive: true });
const receipt = { fixture: hash(fixture), rounds, zooms, selected, cases: [] };
const persist = () => fs.writeFileSync(path.join(evidence, 'advanced-matrix.json'), JSON.stringify(receipt, null, 2));
for (const id of selected) for (const zoom of zooms) {
  const item = cases.find(entry => entry.id === id);
  const directory = path.join(evidence, `${id}-${zoom}`), trial = path.join(directory, 'trial');
  fs.mkdirSync(trial, { recursive: true });
  for (const name of ['markaloo-file.png', 'markaloo-icon.png', 'markaloo-logo.png'])
    fs.copyFileSync(path.join(path.dirname(canonical), name), path.join(trial, name));
  const file = path.join(trial, 'wysiwyg-stress.md');
  fs.writeFileSync(file, setup(fixture, item));
  const initialHash = hash(fs.readFileSync(file));
  const env = { ...process.env, MARKALOO_PREVIEW_EXE: executable, MARKALOO_ADVANCED_CASE: id,
    MARKALOO_ADVANCED_ROUNDS: String(rounds), MARKALOO_INSTALLED_140_CONTROL: String(zoom),
    MARKALOO_INSTALLED_140_EVIDENCE: directory, MARKALOO_INSTALLED_140_FIXTURE: file,
    MARKALOO_FOLLOWUP_SCALE: '1', MARKALOO_VISUAL_MANUAL_STRESS: canonical };
  delete env.MARKALOO_INSTALLED_FOLLOWUP;
  const result = spawnSync(process.execPath, [path.join(__dirname, 'installed-140.cjs')], {
    cwd: path.resolve(__dirname, '../..'), env, encoding: 'utf8', timeout: 180000,
  });
  fs.writeFileSync(path.join(directory, 'stdout.log'), result.stdout || '');
  fs.writeFileSync(path.join(directory, 'stderr.log'), result.stderr || '');
  let detail;
  try { detail = JSON.parse(fs.readFileSync(path.join(directory, 'advanced-receipt.json'), 'utf8')); } catch {}
  const row = { id, zoom, verdict: detail?.verdict || 'UNVERIFIED', exit: result.status,
    initialHash, finalHash: hash(fs.readFileSync(file)), raw: detail?.raw, preview: detail?.preview, error: detail?.error || result.error?.message };
  if (row.verdict === 'PASS' && result.status !== 0) row.verdict = 'FAIL';
  receipt.cases.push(row); persist(); console.log(JSON.stringify(row));
}
for (const id of selected) {
  const byZoom = Object.fromEntries(zooms.map(zoom => [zoom, receipt.cases.find(row => row.id === id && row.zoom === zoom)]));
  if (byZoom[140]?.verdict === 'PASS' && byZoom[100]?.verdict === 'PASS') {
    const comparison = {};
    for (const metric of ['raw', 'preview']) {
      const a = byZoom[140][metric], b = byZoom[100][metric];
      comparison[metric] = { medianRatio: a.median / b.median, p95Ratio: a.p95 / b.p95,
        slow: a.median > b.median * 1.25 && a.median - b.median > 33.3 ||
          a.p95 > b.p95 * 1.25 && a.p95 - b.p95 > 33.3 };
    }
    receipt.cases.find(row => row.id === id && row.zoom === 140).comparison = comparison;
  }
}
persist();
if (receipt.cases.some(row => row.verdict !== 'PASS')) process.exitCode = 1;
