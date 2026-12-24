'use strict';
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args.length < 2) throw new Error('Use: node timing-summary.cjs <timing-rounds.json> [more receipts] <output.json>');
const output = args.pop();
const runs = new Map();
for (const file of args) {
  const receipt = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const run of receipt.runs) {
    const key = `${run.id}:${run.zoom}:${run.round}`;
    if (!runs.has(key) || run.status === 'PASS') runs.set(key, run);
  }
}
const sorted = values => values.filter(Number.isFinite).sort((a, b) => a - b);
const median = values => {
  const list = sorted(values);
  if (!list.length) return null;
  return list.length % 2 ? list[(list.length - 1) / 2] : (list[list.length / 2 - 1] + list[list.length / 2]) / 2;
};
const p95 = values => {
  const list = sorted(values);
  return list.length ? list[Math.ceil(list.length * 0.95) - 1] : null;
};
const cases = [...new Set([...runs.values()].map(run => run.id))];
const report = { cases: {}, overall: 'UNVERIFIED' };
for (const id of cases) {
  const row = report.cases[id] = {};
  for (const zoom of [100, 140]) {
    const selected = [...runs.values()].filter(run => run.id === id && run.zoom === zoom);
    const phases = {};
    for (const phase of ['cold', 'warm']) {
      const samples = selected.flatMap(run => run.phases.filter(value => value.phase === phase && value.status === 'PASS'));
      phases[phase] = { n: samples.length, dom: { p50: median(samples.map(value => value.domMs)),
        p95: p95(samples.map(value => value.domMs)) }, raf: { p50: median(samples.map(value => value.rafMs)),
        p95: p95(samples.map(value => value.rafMs)) }, generation: samples.map(value => value.generation) };
    }
    row[zoom] = { runs: selected.length, passed: selected.filter(run => run.status === 'PASS').length, phases };
  }
  row.crossZoom = {};
  for (const phase of ['cold', 'warm']) {
    const a = row[100].phases[phase], b = row[140].phases[phase];
    row.crossZoom[phase] = a.n === 5 && b.n === 5 ? {
      dom: { p50: b.dom.p50 - a.dom.p50, p95: b.dom.p95 - a.dom.p95 },
      raf: { p50: b.raf.p50 - a.raf.p50, p95: b.raf.p95 - a.raf.p95 },
    } : null;
  }
}
report.overall = cases.length === 17 && Object.values(report.cases).every(row =>
  [100, 140].every(zoom => row[zoom].passed === 5 && ['cold', 'warm'].every(phase => row[zoom].phases[phase].n === 5)))
  ? 'COMPLETE' : 'UNVERIFIED';
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
fs.writeFileSync(output, JSON.stringify(report, null, 2));
console.log(report.overall);
